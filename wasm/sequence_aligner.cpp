#include <emscripten/emscripten.h>
#include <string>
#include <vector>
#include <algorithm>
#include <sstream>
#include <map>

using namespace std;

struct SequenceData {
    string header;
    string sequence;
    string quality;
};

extern "C" {

EMSCRIPTEN_KEEPALIVE
char* parse_fasta(const char* input) {
    string content(input);
    vector<SequenceData> sequences;
    
    istringstream iss(content);
    string line;
    SequenceData current;
    
    while (getline(iss, line)) {
        if (line.empty()) continue;
        
        if (line[0] == '>') {
            if (!current.sequence.empty()) {
                sequences.push_back(current);
            }
            current.header = line.substr(1);
            current.sequence.clear();
        } else {
            current.sequence += line;
        }
    }
    
    if (!current.sequence.empty()) {
        sequences.push_back(current);
    }
    
    string result = "{\n";
    result += "  \"count\": " + to_string(sequences.size()) + ",\n";
    result += "  \"sequences\": [\n";
    
    for (size_t i = 0; i < sequences.size(); ++i) {
        result += "    {\n";
        result += "      \"header\": \"" + sequences[i].header + "\",\n";
        result += "      \"sequence\": \"" + sequences[i].sequence + "\",\n";
        result += "      \"length\": " + to_string(sequences[i].sequence.size()) + "\n";
        result += "    }";
        if (i < sequences.size() - 1) result += ",";
        result += "\n";
    }
    
    result += "  ]\n}";
    
    char* output = new char[result.size() + 1];
    strcpy(output, result.c_str());
    return output;
}

EMSCRIPTEN_KEEPALIVE
char* parse_fastq(const char* input) {
    string content(input);
    vector<SequenceData> sequences;
    
    istringstream iss(content);
    string line;
    int lineType = 0;
    SequenceData current;
    
    while (getline(iss, line)) {
        if (line.empty()) continue;
        
        switch (lineType) {
            case 0:
                if (line[0] == '@') {
                    current.header = line.substr(1);
                    lineType = 1;
                }
                break;
            case 1:
                current.sequence = line;
                lineType = 2;
                break;
            case 2:
                lineType = 3;
                break;
            case 3:
                current.quality = line;
                sequences.push_back(current);
                current = SequenceData();
                lineType = 0;
                break;
        }
    }
    
    string result = "{\n";
    result += "  \"count\": " + to_string(sequences.size()) + ",\n";
    result += "  \"sequences\": [\n";
    
    for (size_t i = 0; i < sequences.size(); ++i) {
        result += "    {\n";
        result += "      \"header\": \"" + sequences[i].header + "\",\n";
        result += "      \"sequence\": \"" + sequences[i].sequence + "\",\n";
        result += "      \"quality\": \"" + sequences[i].quality + "\",\n";
        result += "      \"length\": " + to_string(sequences[i].sequence.size()) + "\n";
        result += "    }";
        if (i < sequences.size() - 1) result += ",";
        result += "\n";
    }
    
    result += "  ]\n}";
    
    char* output = new char[result.size() + 1];
    strcpy(output, result.c_str());
    return output;
}

EMSCRIPTEN_KEEPALIVE
char* needleman_wunsch(const char* seq1_str, const char* seq2_str) {
    string seq1(seq1_str);
    string seq2(seq2_str);
    
    int match = 1;
    int mismatch = -1;
    int gap = -2;
    
    int n = seq1.size();
    int m = seq2.size();
    
    vector<vector<int>> dp(n + 1, vector<int>(m + 1, 0));
    
    for (int i = 0; i <= n; ++i) {
        dp[i][0] = i * gap;
    }
    for (int j = 0; j <= m; ++j) {
        dp[0][j] = j * gap;
    }
    
    for (int i = 1; i <= n; ++i) {
        for (int j = 1; j <= m; ++j) {
            int score = (seq1[i-1] == seq2[j-1]) ? match : mismatch;
            dp[i][j] = max({
                dp[i-1][j-1] + score,
                dp[i-1][j] + gap,
                dp[i][j-1] + gap
            });
        }
    }
    
    string align1, align2, matches;
    int i = n, j = m;
    
    while (i > 0 || j > 0) {
        if (i > 0 && j > 0) {
            int score = (seq1[i-1] == seq2[j-1]) ? match : mismatch;
            if (dp[i][j] == dp[i-1][j-1] + score) {
                align1 = seq1[i-1] + align1;
                align2 = seq2[j-1] + align2;
                matches = (seq1[i-1] == seq2[j-1] ? "|" : "*") + matches;
                --i; --j;
                continue;
            }
        }
        if (i > 0 && dp[i][j] == dp[i-1][j] + gap) {
            align1 = seq1[i-1] + align1;
            align2 = "-" + align2;
            matches = " " + matches;
            --i;
        } else {
            align1 = "-" + align1;
            align2 = seq2[j-1] + align2;
            matches = " " + matches;
            --j;
        }
    }
    
    int matchCount = 0;
    for (char c : matches) {
        if (c == '|') matchCount++;
    }
    
    float identity = (float)matchCount / max(align1.size(), (size_t)1) * 100;
    
    string result = "{\n";
    result += "  \"alignment1\": \"" + align1 + "\",\n";
    result += "  \"alignment2\": \"" + align2 + "\",\n";
    result += "  \"matches\": \"" + matches + "\",\n";
    result += "  \"score\": " + to_string(dp[n][m]) + ",\n";
    result += "  \"identity\": " + to_string(identity) + ",\n";
    result += "  \"match_count\": " + to_string(matchCount) + ",\n";
    result += "  \"gap_count\": " + to_string((int)(align1.size() - matchCount - (matches.size() - matchCount))) + "\n";
    result += "}";
    
    char* output = new char[result.size() + 1];
    strcpy(output, result.c_str());
    return output;
}

EMSCRIPTEN_KEEPALIVE
char* get_base_composition(const char* seq_str) {
    string seq(seq_str);
    map<char, int> counts = {{'A', 0}, {'T', 0}, {'G', 0}, {'C', 0}};
    int total = 0;
    
    for (char c : seq) {
        c = toupper(c);
        if (counts.find(c) != counts.end()) {
            counts[c]++;
            total++;
        }
    }
    
    string result = "{\n";
    result += "  \"A\": {\"count\": " + to_string(counts['A']) + ", \"percent\": " + to_string(total > 0 ? (float)counts['A']/total*100 : 0) + "},\n";
    result += "  \"T\": {\"count\": " + to_string(counts['T']) + ", \"percent\": " + to_string(total > 0 ? (float)counts['T']/total*100 : 0) + "},\n";
    result += "  \"G\": {\"count\": " + to_string(counts['G']) + ", \"percent\": " + to_string(total > 0 ? (float)counts['G']/total*100 : 0) + "},\n";
    result += "  \"C\": {\"count\": " + to_string(counts['C']) + ", \"percent\": " + to_string(total > 0 ? (float)counts['C']/total*100 : 0) + "},\n";
    result += "  \"total\": " + to_string(total) + "\n";
    result += "}";
    
    char* output = new char[result.size() + 1];
    strcpy(output, result.c_str());
    return output;
}

EMSCRIPTEN_KEEPALIVE
void free_memory(char* ptr) {
    delete[] ptr;
}

}